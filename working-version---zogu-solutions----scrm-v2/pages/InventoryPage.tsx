import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useRefresh } from '../contexts/RefreshContext';
import { Product } from '../types';
import { PlusIcon, PencilIcon, TrashIcon, ChevronUpIcon, ChevronDownIcon } from '@heroicons/react/24/outline';
import { generateNextNumber } from '../lib/numberGenerator';

type SortConfig = { key: string; direction: 'asc' | 'desc' };

// Modal component is inlined here as per project constraints
const ProductModal: React.FC<{ product: Product | null; closeModal: () => void; onSave: (product: Partial<Product>) => void; }> = ({ product, closeModal, onSave }) => {
  const { user, profile } = useAuth();
  const [formData, setFormData] = useState({
    name: product?.name || '',
    description: product?.description || '',
    selling_price: product?.selling_price || 0,
    stock_level: product?.stock_level || null,
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({ ...prev, [name]: type === 'number' ? (value === '' ? null : parseFloat(value)) : value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile?.org_id) {
        alert("Cannot save product: User or Organization information is missing.");
        return;
    }
    setLoading(true);

    try {
        let productData: Partial<Product> = { ...formData };

        if (product?.id) { // Editing
            productData.id = product.id;
        } else { // Creating
            const newNumber = await generateNextNumber(profile.org_id, 'product');
            productData = {
                ...productData,
                user_id: user.id,
                org_id: profile.org_id,
                product_number: newNumber,
            };
        }
        onSave(productData);
    } catch (error: any) {
        alert('Error saving product: ' + error.message);
    }
    setLoading(false);
  };
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg p-6">
        <h2 className="text-xl font-bold mb-4">{product ? 'Edit Product' : 'Add New Product'}</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input name="name" value={formData.name} onChange={handleChange} placeholder="Product Name" required className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
          <textarea name="description" value={formData.description} onChange={handleChange} placeholder="Description" className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
          <div className="grid grid-cols-2 gap-4">
            <input name="selling_price" type="number" step="0.01" value={formData.selling_price} onChange={handleChange} placeholder="Selling Price (€)" required className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
            <input name="stock_level" type="number" value={formData.stock_level ?? ''} onChange={handleChange} placeholder="Stock Level (optional)" className="w-full p-2 border rounded dark:bg-gray-700 dark:border-gray-600" />
          </div>
          <div className="flex justify-end space-x-2">
            <button type="button" onClick={closeModal} className="px-4 py-2 bg-gray-200 rounded">Cancel</button>
            <button type="submit" disabled={loading} className="px-4 py-2 text-white bg-primary-600 rounded disabled:bg-primary-300">{loading ? 'Saving...' : 'Save'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};


const InventoryPage: React.FC = () => {
  const { user, profile } = useAuth();
  const { t } = useLanguage();
  const { refreshKey } = useRefresh();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'name', direction: 'asc' });

  const canManageInventory = profile?.role !== 'field_service_employee';
  const canCreate = profile?.role !== 'field_service_employee' && profile?.role !== 'super_admin';
  const isFieldServiceEmployee = profile?.role === 'field_service_employee';

  const fetchProducts = useCallback(async () => {
    if (!user || !profile) return;
    setLoading(true);

    let query = supabase.from('products').select('*, organizations(name)');

    if (profile.role !== 'super_admin') {
      query = query.eq('org_id', profile.org_id);
    }
    
    if (searchTerm) {
      query = query.or(`name.ilike.%${searchTerm}%,product_number.ilike.%${searchTerm}%`);
    }

    const { data, error } = await query.order(sortConfig.key, { ascending: sortConfig.direction === 'asc' });

    if (error) console.error('Error fetching products:', error);
    else setProducts(data as any);
    
    setLoading(false);
  }, [user, profile, searchTerm, sortConfig]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts, refreshKey]);

  const handleSort = (key: string) => {
    setSortConfig(prevConfig => ({
      key,
      direction: prevConfig.key === key && prevConfig.direction === 'asc' ? 'desc' : 'asc'
    }));
  };

  const handleOpenModal = (product: Product | null = null) => {
    setSelectedProduct(product);
    setIsModalOpen(true);
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedProduct(null);
  };

  const handleSaveProduct = async (productData: Partial<Product>) => {
    const { data, error } = await supabase.from('products').upsert(productData).select().single();
    if (error) alert('Error saving product: ' + error.message);
    else {
      fetchProducts();
      handleCloseModal();
    }
  };

  const handleDeleteProduct = async (id: number) => {
    if (window.confirm('Are you sure you want to delete this product?')) {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (error) alert('Error deleting product: ' + error.message);
      else setProducts(products.filter(p => p.id !== id));
    }
  };

  const SortableHeader: React.FC<{ sortKey: string; label: string; }> = ({ sortKey, label }) => (
    <th 
        className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider cursor-pointer"
        onClick={() => handleSort(sortKey)}
    >
        <div className="flex items-center">
            <span>{label}</span>
            {sortConfig.key === sortKey && (
                sortConfig.direction === 'asc' ? <ChevronUpIcon className="w-4 h-4 ml-1" /> : <ChevronDownIcon className="w-4 h-4 ml-1" />
            )}
        </div>
    </th>
  );
  
  const MobileProductCard: React.FC<{ product: Product }> = ({ product }) => (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 space-y-2">
        <div className="flex justify-between items-start">
            <div>
                <p className="font-bold">{product.name}</p>
                <p className="text-sm font-mono text-gray-500">{product.product_number}</p>
            </div>
            <span className="font-bold text-lg">€{product.selling_price.toFixed(2)}</span>
        </div>
        <p className="text-sm text-gray-500 dark:text-gray-400">
            Stock: {product.stock_level ?? 'N/A'}
        </p>
    </div>
  );

  return (
    <>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-center">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">{t('inventory')}</h1>
          {canCreate && (
            <button onClick={() => handleOpenModal()} className="mt-4 sm:mt-0 inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md shadow-sm hover:bg-primary-700">
              <PlusIcon className="w-5 h-5 mr-2" /> New Product
            </button>
          )}
        </div>

        <div className="p-4 bg-white rounded-lg shadow-md dark:bg-gray-800">
          <input 
            type="text"
            placeholder="Search by name or product number..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full p-2 border border-gray-300 rounded-md shadow-sm dark:bg-gray-700 dark:border-gray-600"
          />
        </div>

        {loading ? <div className="p-6 text-center text-gray-500">Loading...</div> : (
          isFieldServiceEmployee ? (
            <div className="space-y-4">
                 {products.length > 0 ? products.map(product => (
                    <MobileProductCard key={product.id} product={product} />
                  )) : <p className="p-6 text-center text-gray-500">No products found.</p>}
            </div>
          ) : (
            <div className="bg-white rounded-lg shadow-md dark:bg-gray-800 overflow-hidden">
                <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700/50">
                    <tr>
                        <SortableHeader sortKey="product_number" label="Product #" />
                        <SortableHeader sortKey="name" label="Name" />
                        {profile?.role === 'super_admin' && <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Organization</th>}
                        <SortableHeader sortKey="selling_price" label="Price" />
                        <SortableHeader sortKey="stock_level" label="Stock" />
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">{t('actions')}</th>
                    </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                    {products.map(product => (
                        <tr key={product.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-mono text-gray-500 dark:text-gray-400">{product.product_number}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-200">{product.name}</td>
                        {profile?.role === 'super_admin' && <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{(product as any).organizations?.name || 'N/A'}</td>}
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-200">€{product.selling_price.toFixed(2)}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">{product.stock_level ?? 'N/A'}</td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                            {canManageInventory && (
                            <>
                                <button onClick={() => handleOpenModal(product)} className="text-primary-600 hover:text-primary-800"><PencilIcon className="w-5 h-5"/></button>
                                <button onClick={() => handleDeleteProduct(product.id)} className="text-red-600 hover:text-red-800"><TrashIcon className="w-5 h-5"/></button>
                            </>
                            )}
                        </td>
                        </tr>
                    ))}
                    </tbody>
                </table>
                </div>
            </div>
            )
        )}
      </div>
      {isModalOpen && <ProductModal product={selectedProduct} closeModal={handleCloseModal} onSave={handleSaveProduct} />}
    </>
  );
};

export default InventoryPage;